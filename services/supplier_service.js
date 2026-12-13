const db = require("../config/db");
const sqlsvc = require("./sqlserver");

// Helper for escaping SQL strings
const escapeSql = (val) => {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'number') return val;
  return `'${String(val).replace(/'/g, "''")}'`;
};

// Initialize SQLite tables
db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS suppliers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL
    )
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS supplier_modules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      supplier_id INTEGER,
      module_code TEXT,
      FOREIGN KEY(supplier_id) REFERENCES suppliers(id) ON DELETE CASCADE
    )
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS supplier_deposits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      supplier_id INTEGER,
      date TEXT,
      amount REAL DEFAULT 0
    )
  `);
  // Pastikan index unik ada agar INSERT OR REPLACE berfungsi dengan benar
  db.run(`CREATE UNIQUE INDEX IF NOT EXISTS idx_supplier_deposits_unique ON supplier_deposits(supplier_id, date)`);

  // Migration: Add description column if not exists
  db.run("ALTER TABLE supplier_deposits ADD COLUMN description TEXT", (err) => {
    // Ignore error if column already exists
  });
});

async function getSuppliers() {
  return new Promise((resolve, reject) => {
    db.all("SELECT * FROM suppliers ORDER BY name ASC", [], (err, rows) => {
      if (err) return reject(err);
      resolve(rows);
    });
  });
}

async function addSupplier(name) {
  return new Promise((resolve, reject) => {
    db.run("INSERT INTO suppliers (name) VALUES (?)", [name], function (err) {
      if (err) return reject(err);
      resolve(this.lastID);
    });
  });
}

async function updateSupplier(id, name) {
  return new Promise((resolve, reject) => {
    db.run("UPDATE suppliers SET name = ? WHERE id = ?", [name, id], (err) => {
      if (err) return reject(err);
      resolve();
    });
  });
}

async function deleteSupplier(id) {
  return new Promise((resolve, reject) => {
    db.run("DELETE FROM suppliers WHERE id = ?", [id], (err) => {
      if (err) return reject(err);
      resolve();
    });
  });
}

async function getSupplierModules(supplierId) {
  return new Promise((resolve, reject) => {
    db.all(
      "SELECT * FROM supplier_modules WHERE supplier_id = ?",
      [supplierId],
      (err, rows) => {
        if (err) return reject(err);
        resolve(rows);
      }
    );
  });
}

async function addSupplierModule(supplierId, moduleCode) {
  return new Promise((resolve, reject) => {
    // Cek duplikasi dulu
    db.get("SELECT id FROM supplier_modules WHERE supplier_id = ? AND module_code = ?", [supplierId, moduleCode], (err, row) => {
      if (err) return reject(err);
      if (row) return resolve(); // Sudah ada, skip

      db.run(
        "INSERT INTO supplier_modules (supplier_id, module_code) VALUES (?, ?)",
        [supplierId, moduleCode],
        (err) => {
          if (err) return reject(err);
          resolve();
        }
      );
    });
  });
}

async function removeSupplierModule(id) {
  return new Promise((resolve, reject) => {
    db.run("DELETE FROM supplier_modules WHERE id = ?", [id], (err) => {
      if (err) return reject(err);
      resolve();
    });
  });
}

async function getSuppliersWithModules() {
  const suppliers = await getSuppliers();
  const modules = await new Promise((resolve, reject) => {
    db.all("SELECT * FROM supplier_modules", [], (err, rows) => {
      if (err) return reject(err);
      resolve(rows);
    });
  });
  
  const modMap = {};
  modules.forEach(m => {
    if (!modMap[m.supplier_id]) modMap[m.supplier_id] = [];
    modMap[m.supplier_id].push(m);
  });

  return suppliers.map(s => ({ ...s, modules: modMap[s.id] || [] }));
}

async function setSupplierDeposit(supplierId, date, amount, description = '') {
  return new Promise((resolve, reject) => {
    const sId = parseInt(supplierId, 10);
    const amt = parseFloat(amount);
    const desc = (description || '').trim();

    // Debugging: Cek data yang masuk di console server
    console.log(`[setSupplierDeposit] ID: ${supplierId} -> ${sId}, Date: ${date}, Amount: ${amount} -> ${amt}, Desc: ${desc}`);

    if (isNaN(sId)) return reject(new Error("Invalid Supplier ID"));

    db.serialize(() => {
      // Hapus data lama terlebih dahulu untuk memastikan tidak ada duplikat
      // (Solusi aman jika UNIQUE INDEX belum terbentuk sempurna di database yang sudah ada)
      db.run("DELETE FROM supplier_deposits WHERE supplier_id = ? AND date = ?", [sId, date], (err) => {
        if (err) return reject(err);
        
        db.run("INSERT INTO supplier_deposits (supplier_id, date, amount, description) VALUES (?, ?, ?, ?)", [sId, date, amt, desc], (err) => {
          if (err) return reject(err);
          resolve();
        });
      });
    });
  });
}

async function getModuleReport(dateStr) {
  const suppliers = await getSuppliers();
  
  // 1. Batch fetch all modules and deposits
  const allModules = await new Promise((resolve, reject) => {
    db.all("SELECT * FROM supplier_modules", [], (err, rows) => {
      if (err) return reject(err);
      resolve(rows);
    });
  });

  const deposits = await new Promise((resolve, reject) => {
    db.all("SELECT * FROM supplier_deposits WHERE date = ?", [dateStr], (err, rows) => {
      if (err) return reject(err);
      resolve(rows);
    });
  });

  // Map data for easy access
  const modulesBySupplier = {};
  const allCodesSet = new Set();
  allModules.forEach(m => {
    if (!modulesBySupplier[m.supplier_id]) modulesBySupplier[m.supplier_id] = [];
    modulesBySupplier[m.supplier_id].push(m);
    if (m.module_code) allCodesSet.add(m.module_code);
  });

  const depositsMap = {};
  deposits.forEach(d => {
    depositsMap[d.supplier_id] = {
      amount: d.amount,
      description: d.description
    };
  });

  // 2. Batch fetch from SQL Server (Module Info & Usage)
  const uniqueCodes = Array.from(allCodesSet);
  let moduleInfos = {};
  let usageStats = {};

  if (uniqueCodes.length > 0) {
    const escapedCodesList = uniqueCodes.map(c => escapeSql(c)).join(',');
    const startDate = `${dateStr} 00:00:00`;
    const endDate = `${dateStr} 23:59:59`;

    try {
      // Parallelize SQL Server batch queries
      const [modRes, usageRes] = await Promise.all([
        sqlsvc.query(`SELECT kode, label, saldo FROM modul WHERE kode IN (${escapedCodesList})`),
        sqlsvc.query(`
          SELECT 
            kode_modul,
            SUM(CASE WHEN status = 20 THEN ISNULL(harga_beli, 0) ELSE 0 END) as pakai_sukses,
            SUM(CASE WHEN status = 2 THEN ISNULL(harga_beli, 0) ELSE 0 END) as pakai_pending,
            SUM(CASE WHEN status = 20 THEN 1 ELSE 0 END) as count_sukses,
            SUM(CASE WHEN status IN (40,47,50,52,53) THEN 1 ELSE 0 END) as count_gagal
          FROM transaksi
          WHERE kode_modul IN (${escapedCodesList})
            AND tgl_entri >= '${startDate}' 
            AND tgl_entri <= '${endDate}'
          GROUP BY kode_modul
        `)
      ]);

      if (modRes) modRes.forEach(r => moduleInfos[r.kode] = r);
      if (usageRes) {
        usageRes.forEach(r => {
          usageStats[r.kode_modul] = {
            sukses: r.pakai_sukses || 0,
            pending: r.pakai_pending || 0,
            cnt_sukses: r.count_sukses || 0,
            cnt_gagal: r.count_gagal || 0
          };
        });
      }
    } catch (e) {
      console.error("Error batch fetching SQL Server data:", e.message);
    }
  }

  // 3. Process per supplier (Parallelized)
  const reportData = await Promise.all(suppliers.map(async (supplier) => {
    const sMods = modulesBySupplier[supplier.id] || [];
    const modCodes = sMods.map(m => m.module_code);

    let supplierStats = {
      supplier_id: supplier.id,
      supplier_name: supplier.name,
      modules: [],
      saldo_awal: 0,
      trx_sukses: 0,
      trx_gagal: 0,
      penambahan: depositsMap[supplier.id]?.amount || 0,
      keterangan: depositsMap[supplier.id]?.description || '', // Tambahkan field keterangan
      total_saldo: 0,
      pemakaian: 0,
      pemakaian_sukses: 0,
      pemakaian_pending: 0,
      stok_akhir: 0,
      saldo_real: 0,
      selisih: 0
    };

    // Fill modules from cache
    for (const m of sMods) {
      const code = m.module_code;
      const info = moduleInfos[code] || { label: code };
      const usage = usageStats[code] || { sukses: 0, pending: 0, cnt_sukses: 0, cnt_gagal: 0 };
      
      supplierStats.modules.push({ 
        code: code, 
        label: info.label,
        pemakaian: usage.sukses,
        trx_sukses: usage.cnt_sukses,
        trx_gagal: usage.cnt_gagal
      });
      supplierStats.pemakaian_sukses += usage.sukses;
      supplierStats.pemakaian_pending += usage.pending;
      supplierStats.trx_sukses += usage.cnt_sukses;
      supplierStats.trx_gagal += usage.cnt_gagal;
    }
    supplierStats.pemakaian = supplierStats.pemakaian_sukses + supplierStats.pemakaian_pending;

    // Fetch Saldo Awal & Real (Specific to supplier's module set)
    if (modCodes.length > 0) {
      const escapedCodes = modCodes.map(c => escapeSql(c)).join(',');
      const startDate = `${dateStr} 00:00:00`;
      const endDate = `${dateStr} 23:59:59`;

      try {
        const [saRes, srRes] = await Promise.all([
          sqlsvc.query(`
            SELECT TOP 1 saldo_supplier
            FROM transaksi
            WHERE kode_modul IN (${escapedCodes})
              AND tgl_entri < '${startDate}'
              AND saldo_supplier > 0
            ORDER BY tgl_entri DESC
          `),
          sqlsvc.query(`
            SELECT TOP 1 saldo_supplier
            FROM transaksi
            WHERE kode_modul IN (${escapedCodes})
              AND tgl_entri <= '${endDate}'
              AND saldo_supplier > 0
            ORDER BY tgl_entri DESC
          `)
        ]);

        if (saRes && saRes[0]) supplierStats.saldo_awal = Number(saRes[0].saldo_supplier);
        if (srRes && srRes[0]) supplierStats.saldo_real = Number(srRes[0].saldo_supplier);
      } catch (e) { 
        console.error(`Error fetching saldo for supplier ${supplier.name}:`, e.message); 
      }
    }

    supplierStats.total_saldo = supplierStats.saldo_awal + supplierStats.penambahan;
    supplierStats.stok_akhir = supplierStats.total_saldo - supplierStats.pemakaian;
    supplierStats.selisih = supplierStats.saldo_real - supplierStats.stok_akhir;

    return supplierStats;
  }));

  return reportData;
}

module.exports = {
  getSuppliers,
  addSupplier,
  updateSupplier,
  deleteSupplier,
  getSupplierModules,
  addSupplierModule,
  removeSupplierModule,
  getModuleReport,
  setSupplierDeposit,
  getSuppliersWithModules
};