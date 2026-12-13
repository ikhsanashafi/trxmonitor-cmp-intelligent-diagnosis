  const sqlsvc = require('./sqlserver');
  const mssql = require('mssql');
  console.log('[System] Loading services/mutasi.js ...');


  async function getDepositMutasi(limit = 20, offset = 0, filters = {}) {
    // Build filter SQL
    let where = "([keterangan] LIKE '%deposit%' OR [keterangan] LIKE '%tiket%' OR [keterangan] LIKE '%manual%')";
    const params = [];

    if (filters.kode_reseller) {
      where += " AND [kode_reseller] = @kode_reseller";
      params.push({ name: 'kode_reseller', type: mssql.NVarChar, value: filters.kode_reseller });
    }
    if (filters.tanggal_awal && filters.tanggal_akhir) {
      // Compare only date part
      where += " AND CONVERT(date, [tanggal]) >= @tgl_awal AND CONVERT(date, [tanggal]) <= @tgl_akhir";
      params.push({ name: 'tgl_awal', type: mssql.Date, value: filters.tanggal_awal });
      params.push({ name: 'tgl_akhir', type: mssql.Date, value: filters.tanggal_akhir });
    } else if (filters.tanggal_awal) {
      where += " AND CONVERT(date, [tanggal]) >= @tgl_awal";
      params.push({ name: 'tgl_awal', type: mssql.Date, value: filters.tanggal_awal });
    } else if (filters.tanggal_akhir) {
      where += " AND CONVERT(date, [tanggal]) <= @tgl_akhir";
      params.push({ name: 'tgl_akhir', type: mssql.Date, value: filters.tanggal_akhir });
    }
    if (filters.keterangan) {
      where += " AND [keterangan] LIKE @keterangan";
      params.push({ name: 'keterangan', type: mssql.NVarChar, value: `%${filters.keterangan}%` });
    }
    const sql = `
      SELECT * FROM (
        SELECT 
          [kode], [kode_reseller],
          FORMAT([tanggal], 'dd/MM/yy HH:mm:ss') AS tanggal,
          [jumlah], [keterangan], [kode_reseller_2], [jenis], [kode_transaksi], [kode_outbox], [saldo_akhir], [kode_pemakai], [wrkirim], [kode_dompet],
          ROW_NUMBER() OVER (ORDER BY [tanggal] DESC) AS rn
        FROM mutasi
        WHERE ${where}
      ) AS t
      WHERE t.rn > ${offset} AND t.rn <= ${offset + limit}
      ORDER BY t.rn
    `;
    try {
      const result = await sqlsvc.query(sql, params);
      return Array.isArray(result) ? result : [];
    } catch (err) {
      // Log error jika perlu: console.error('Error getDepositMutasi:', err);
      return [];
    }
  }

  async function getDepositMutasiCount(filters = {}) {
    // Build filter SQL
    let where = "([keterangan] LIKE '%deposit%' OR [keterangan] LIKE '%tiket%' OR [keterangan] LIKE '%manual%')";
    const params = [];

    if (filters.kode_reseller) {
      where += " AND [kode_reseller] = @kode_reseller";
      params.push({ name: 'kode_reseller', type: mssql.NVarChar, value: filters.kode_reseller });
    }
    if (filters.tanggal_awal && filters.tanggal_akhir) {
      where += " AND CONVERT(date, [tanggal]) >= @tgl_awal AND CONVERT(date, [tanggal]) <= @tgl_akhir";
      params.push({ name: 'tgl_awal', type: mssql.Date, value: filters.tanggal_awal });
      params.push({ name: 'tgl_akhir', type: mssql.Date, value: filters.tanggal_akhir });
    } else if (filters.tanggal_awal) {
      where += " AND CONVERT(date, [tanggal]) >= @tgl_awal";
      params.push({ name: 'tgl_awal', type: mssql.Date, value: filters.tanggal_awal });
    } else if (filters.tanggal_akhir) {
      where += " AND CONVERT(date, [tanggal]) <= @tgl_akhir";
      params.push({ name: 'tgl_akhir', type: mssql.Date, value: filters.tanggal_akhir });
    }
    if (filters.keterangan) {
      where += " AND [keterangan] LIKE @keterangan";
      params.push({ name: 'keterangan', type: mssql.NVarChar, value: `%${filters.keterangan}%` });
    }
    const sql = `SELECT COUNT(*) as total FROM mutasi WHERE ${where}`;
    try {
      const result = await sqlsvc.query(sql, params);
      return result && result[0] ? result[0].total : 0;
    } catch (err) {
      // Log error jika perlu: console.error('Error getDepositMutasiCount:', err);
      return 0;
    }
  }

  // Helper global untuk membersihkan string dari quotes (single/double) dan spasi
  const cleanStr = s => String(s || '').replace(/^['"]+|['"]+$/g, '').trim();

  function getRowValues(r) {
    if (Array.isArray(r)) return r;
    if (typeof r === 'object' && r !== null) {
      return Object.keys(r).sort((a, b) => Number(a) - Number(b)).map(k => r[k]);
    }
    return [];
  }

  function parseBca(row, colMap) {
    let bankTanggal = colMap.date !== -1 ? cleanStr(row[colMap.date]) : '';
    let bankKeterangan = colMap.desc !== -1 ? cleanStr(row[colMap.desc]) : '';
    let bankJumlahRaw = colMap.amount !== -1 ? cleanStr(row[colMap.amount]) : '0';

    if (!bankTanggal || /saldo|total|debet|kredit/i.test(bankTanggal)) return null;

    let bankTipe = '';
    if (colMap.amount !== -1 && row.length > colMap.amount + 1) {
      const typeVal = cleanStr(row[colMap.amount + 1]).toUpperCase();
      if (typeVal === 'CR' || typeVal === 'DB') bankTipe = typeVal;
    }
    if (!bankTipe) {
      const ketLower = bankKeterangan.toLowerCase();
      if (ketLower.includes(' cr ') || ketLower.includes('kredit') || ketLower.includes('setoran tunai')) bankTipe = 'CR';
      else if (ketLower.includes(' db ') || ketLower.includes('debet') || ketLower.includes('tarikan tunai')) bankTipe = 'DB';
    }

    let cleanAmt = bankJumlahRaw.replace(/[^0-9.,-]/g, '');
    if (cleanAmt.includes(',') && cleanAmt.includes('.')) {
      cleanAmt = cleanAmt.lastIndexOf(',') > cleanAmt.lastIndexOf('.') ? cleanAmt.replace(/\./g, '').replace(',', '.') : cleanAmt.replace(/,/g, '');
    } else if (cleanAmt.includes(',')) {
      cleanAmt = cleanAmt.replace(',', '.');
    }
    let bankJumlah = parseFloat(cleanAmt);
    if (isNaN(bankJumlah)) bankJumlah = 0;

    return { bankTanggal, bankKeterangan, bankJumlah, bankTipe };
  }

  function parseBcaPt(row, colMap) {
      let bankTanggal = colMap.date !== -1 ? cleanStr(row[colMap.date]) : '';
      let bankKeterangan = colMap.desc !== -1 ? cleanStr(row[colMap.desc]) : '';
      let bankJumlahRaw = colMap.amount !== -1 ? cleanStr(row[colMap.amount]) : '0';

      if (!bankTanggal) return null;

      let bankTipe = '';
      const amountParts = bankJumlahRaw.split(' ');
      if (amountParts.length > 0) {
          const tipe = amountParts[amountParts.length - 1];
          if (tipe === 'CR' || tipe === 'DB') {
              bankTipe = tipe;
              amountParts.pop();
              bankJumlahRaw = amountParts.join(' ');
          }
      }

      let cleanAmt = bankJumlahRaw.replace(/[^0-9.,-]/g, '');
      if (cleanAmt.includes(',') && cleanAmt.includes('.')) {
          cleanAmt = cleanAmt.lastIndexOf(',') > cleanAmt.lastIndexOf('.') ? cleanAmt.replace(/\./g, '').replace(',', '.') : cleanAmt.replace(/,/g, '');
      } else if (cleanAmt.includes(',')) {
          cleanAmt = cleanAmt.replace(',', '.');
      }
      let bankJumlah = parseFloat(cleanAmt);
      if (isNaN(bankJumlah)) bankJumlah = 0;

      return { bankTanggal, bankKeterangan, bankJumlah, bankTipe };
  }

  function parseBri(row, colMap) {
      let bankTanggal = colMap.date !== -1 ? cleanStr(row[colMap.date]) : '';
      let bankKeterangan = colMap.desc !== -1 ? cleanStr(row[colMap.desc]) : '';
      let mutasiDebet = colMap.debit !== -1 ? cleanStr(row[colMap.debit]) : '0';
      let mutasiKredit = colMap.credit !== -1 ? cleanStr(row[colMap.credit]) : '0';

      if (!bankTanggal || !/^\d{4}-\d{2}-\d{2}/.test(bankTanggal)) return null;

      let bankJumlah = 0;
      let bankTipe = '';

      const debet = parseFloat(mutasiDebet.replace(/[^0-9.]/g, ''));
      const kredit = parseFloat(mutasiKredit.replace(/[^0-9.]/g, ''));

      if (!isNaN(kredit) && kredit > 0) {
          bankJumlah = kredit;
          bankTipe = 'CR';
      } else if (!isNaN(debet) && debet > 0) {
          bankJumlah = debet;
          bankTipe = 'DB';
      } else {
          return null; // No valid amount
      }

      return { bankTanggal, bankKeterangan, bankJumlah, bankTipe };
  }

  function detectFormat(rows) {
      let format = 'UNKNOWN';
      let headerIdx = -1;
      let colMap = {};

      for (let i = 0; i < Math.min(rows.length, 20); i++) {
        const row = getRowValues(rows[i]).map(v => cleanStr(v).toLowerCase());

        if (row.includes('tgl_tran') && row.includes('mutasi_debet')) {
            return { format: 'BRI', headerIdx: i, colMap: { date: row.indexOf('tgl_tran'), desc: row.indexOf('desk_tran'), debit: row.indexOf('mutasi_debet'), credit: row.indexOf('mutasi_kredit') } };
        }
        if (row.includes('tanggal transaksi') && row.includes('jumlah')) {
            return { format: 'BCA_PT', headerIdx: i, colMap: { date: row.indexOf('tanggal transaksi'), desc: row.indexOf('keterangan'), amount: row.indexOf('jumlah') } };
        }
        if (row.includes('tanggal') && row.includes('jumlah') && row.includes('keterangan')) {
            return { format: 'BCA', headerIdx: i, colMap: { date: row.indexOf('tanggal'), desc: row.indexOf('keterangan'), amount: row.indexOf('jumlah') } };
        }
      }
      return { format, headerIdx, colMap };
  }

  async function cocokkanMutasiBank(bankData, dbData) {
    if (!Array.isArray(bankData)) return [];
    if (!Array.isArray(dbData)) dbData = [];

    let dbItems = dbData.map(d => ({
      ...d,
      matched: false,
      amountNum: Number(d.jumlah)
    }));

    let allParsedBankData = [];

    for (const fileContent of bankData) { // Loop per file
      const { format, headerIdx, colMap } = detectFormat(fileContent);

      if (headerIdx === -1) {
        console.warn('[cocokkanMutasiBank] Header not found for one of the files, skipping.');
        continue;
      }
      console.log(`[cocokkanMutasiBank] Detected format: ${format}`);

      for (let i = headerIdx + 1; i < fileContent.length; i++) {
        const row = getRowValues(fileContent[i]);
        let parsedData;
        if (format === 'BRI') parsedData = parseBri(row, colMap);
        else if (format === 'BCA_PT') parsedData = parseBcaPt(row, colMap);
        else parsedData = parseBca(row, colMap);
        
        if (parsedData) allParsedBankData.push(parsedData);
      }
    }

    const combinedData = [];
    allParsedBankData.forEach(bankTx => {
      const idx = dbItems.findIndex(d => !d.matched && Math.abs(d.amountNum - bankTx.bankJumlah) < 1);
      if (idx !== -1) {
        dbItems[idx].matched = true;
        combinedData.push({
          source: 'matched',
          bank: { tanggal: bankTx.bankTanggal, keterangan: bankTx.bankKeterangan, jumlah: bankTx.bankJumlah, tipe: bankTx.bankTipe },
          db: dbItems[idx]
        });
      } else {
        combinedData.push({
          source: 'bank_only',
          bank: { tanggal: bankTx.bankTanggal, keterangan: bankTx.bankKeterangan, jumlah: bankTx.bankJumlah, tipe: bankTx.bankTipe },
          db: null
        });
      }
    });

    dbItems.forEach(item => {
      if (!item.matched) {
        combinedData.push({ source: 'db_only', bank: null, db: item });
      }
    });

    // Sort by date (ascending)
    combinedData.sort((a, b) => {
      const getDate = (item) => {
        const dateStr = item.bank ? item.bank.tanggal : item.db.tanggal;
        if (!dateStr) return null;
        // Handle BCA dd/mm/yyyy
        if (dateStr.includes('/')) {
          const parts = dateStr.split('/');
          if (parts.length === 3) return new Date(`${parts[2]}-${parts[1]}-${parts[0]}`);
        }
        // Handle BRI yyyy-mm-dd hh:mm:ss and Otomax
        return new Date(dateStr);
      };
      const dateA = getDate(a);
      const dateB = getDate(b);
      if (!dateA || isNaN(dateA.getTime())) return 1;
      if (!dateB || isNaN(dateB.getTime())) return -1;
      return dateA - dateB;
    });

    return { results: combinedData, dbItems: [] };
  }

  async function debugFile(fileContent) {
    const { format, headerIdx, colMap } = detectFormat(fileContent);
    const parsedRows = [];
    if (headerIdx !== -1) {
        for (let i = headerIdx + 1; i < fileContent.length; i++) {
            const row = getRowValues(fileContent[i]);
            let parsed = null;
            if (format === 'BRI') parsed = parseBri(row, colMap);
            else if (format === 'BCA_PT') parsed = parseBcaPt(row, colMap);
            else if (format === 'BCA') parsed = parseBca(row, colMap);
            
            if (parsed) parsedRows.push(parsed);
        }
    }
    return { format, headerIdx, colMap, rawRows: fileContent.slice(0, 20), parsedRows: parsedRows.slice(0, 20) };
  }

  module.exports = {
    getDepositMutasi,
    getDepositMutasiCount,
    cocokkanMutasiBank,
    debugFile
  };
