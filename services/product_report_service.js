// d:\Kerja\trx-monitor\services\product_report_service.js
// d:\Kerja\trx-monitor\services\product_report_service.js
const db = require("../config/db");
const sqlsvc = require("./sqlserver");
const { escapeSql } = require("./utils");

// Initialize SQLite tables for Product Groups
db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS product_groups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL
    )
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS product_group_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      group_id INTEGER,
      product_code TEXT,
      FOREIGN KEY(group_id) REFERENCES product_groups(id) ON DELETE CASCADE
    )
  `);
});

// --- CRUD Product Groups ---

async function getProductGroups() {
  return new Promise((resolve, reject) => {
    db.all("SELECT * FROM product_groups ORDER BY name ASC", [], (err, rows) => {
      if (err) return reject(err);
      resolve(rows);
    });
  });
}

async function addProductGroup(name) {
  return new Promise((resolve, reject) => {
    db.run("INSERT INTO product_groups (name) VALUES (?)", [name], function (err) {
      if (err) return reject(err);
      resolve(this.lastID);
    });
  });
}

async function updateProductGroup(id, name) {
  return new Promise((resolve, reject) => {
    db.run("UPDATE product_groups SET name = ? WHERE id = ?", [name, id], (err) => {
      if (err) return reject(err);
      resolve();
    });
  });
}

async function deleteProductGroup(id) {
  return new Promise((resolve, reject) => {
    db.run("DELETE FROM product_groups WHERE id = ?", [id], (err) => {
      if (err) return reject(err);
      resolve();
    });
  });
}

// --- CRUD Product Group Items ---

async function getProductGroupItems(groupId) {
  return new Promise((resolve, reject) => {
    db.all(
      "SELECT * FROM product_group_items WHERE group_id = ?",
      [groupId],
      (err, rows) => {
        if (err) return reject(err);
        resolve(rows);
      }
    );
  });
}

async function addProductGroupItem(groupId, productCode) {
  return new Promise((resolve, reject) => {
    // Cek duplikasi
    db.get("SELECT id FROM product_group_items WHERE group_id = ? AND product_code = ?", [groupId, productCode], (err, row) => {
      if (err) return reject(err);
      if (row) return resolve(); // Sudah ada

      db.run(
        "INSERT INTO product_group_items (group_id, product_code) VALUES (?, ?)",
        [groupId, productCode],
        (err) => {
          if (err) return reject(err);
          resolve();
        }
      );
    });
  });
}

async function removeProductGroupItem(id) {
  return new Promise((resolve, reject) => {
    db.run("DELETE FROM product_group_items WHERE id = ?", [id], (err) => {
      if (err) return reject(err);
      resolve();
    });
  });
}

// --- Report Logic ---

async function getProductUsageByModule(productCodes, startDate, endDate) {
  if (!productCodes || productCodes.length === 0) return [];

  // Bungkus setiap kode produk dengan escapeSql agar aman dan sesuai format SQL ('CODE')
  const escapedCodes = productCodes
    .filter(c => c && typeof c === 'string') // Validasi tipe data
    .map(c => escapeSql(c.trim()))
    .join(',');
  
  if (!escapedCodes) return [];

  // Query untuk mengelompokkan berdasarkan Modul
  const query = `
    SELECT
      t.kode_modul,
      m.label as nama_modul,
      COUNT(*) as total_trx,
      SUM(CASE WHEN t.status = 20 THEN 1 ELSE 0 END) as sukses,
      SUM(CASE WHEN t.status = 20 THEN ISNULL(t.harga_beli, 0) ELSE 0 END) as total_pemakaian
    FROM transaksi t
    LEFT JOIN modul m ON t.kode_modul = m.kode
    WHERE t.kode_produk IN (${escapedCodes})
      AND t.tgl_entri >= CONVERT(DATETIME, '${startDate} 00:00:00', 120)
      AND t.tgl_entri <= CONVERT(DATETIME, '${endDate} 23:59:59', 120)
    GROUP BY t.kode_modul, m.label
    ORDER BY total_pemakaian DESC
  `;

  try {
    const rows = await sqlsvc.query(query);
    return rows;
  } catch (e) {
    console.error("[ProductReport] Error:", e);
    throw e;
  }
}

async function getProductUsageByCode(productCodes, startDate, endDate) {
  if (!productCodes || productCodes.length === 0) return [];

  const escapedCodes = productCodes
    .filter(c => c && typeof c === 'string')
    .map(c => escapeSql(c.trim()))
    .join(',');

  if (!escapedCodes) return [];

  const query = `
    SELECT
      t.kode_produk,
      COUNT(*) as total_trx,
      SUM(CASE WHEN t.status = 20 THEN 1 ELSE 0 END) as sukses,
      SUM(CASE WHEN t.status = 20 THEN ISNULL(t.harga_beli, 0) ELSE 0 END) as total_pemakaian
    FROM transaksi t
    WHERE t.kode_produk IN (${escapedCodes})
      AND t.tgl_entri >= CONVERT(DATETIME, '${startDate} 00:00:00', 120)
      AND t.tgl_entri <= CONVERT(DATETIME, '${endDate} 23:59:59', 120)
    GROUP BY t.kode_produk
    ORDER BY total_pemakaian DESC
  `;

  try {
    const rows = await sqlsvc.query(query);
    return rows;
  } catch (e) {
    console.error("[ProductReport] Error:", e);
    throw e;
  }
}

async function getProductUsageByReseller(productCodes, startDate, endDate) {
  if (!productCodes || productCodes.length === 0) return [];

  const escapedCodes = productCodes
    .filter(c => c && typeof c === 'string')
    .map(c => escapeSql(c.trim()))
    .join(',');

  if (!escapedCodes) return [];

  const query = `
    SELECT
      t.kode_reseller,
      r.nama as nama_reseller,
      COUNT(*) as total_trx,
      SUM(CASE WHEN t.status = 20 THEN 1 ELSE 0 END) as sukses,
      SUM(CASE WHEN t.status = 20 THEN ISNULL(t.harga_beli, 0) ELSE 0 END) as total_pemakaian
    FROM transaksi t
    LEFT JOIN reseller r ON t.kode_reseller = r.kode
    WHERE t.kode_produk IN (${escapedCodes})
      AND t.tgl_entri >= CONVERT(DATETIME, '${startDate} 00:00:00', 120)
      AND t.tgl_entri <= CONVERT(DATETIME, '${endDate} 23:59:59', 120)
    GROUP BY t.kode_reseller, r.nama
    ORDER BY total_pemakaian DESC
  `;

  try {
    const rows = await sqlsvc.query(query);
    return rows;
  } catch (e) {
    console.error("[ProductReport] Error:", e);
    throw e;
  }
}

async function getGroupedProductReport(startDate, endDate) {
  const groups = await getProductGroups();
  
  // 1. Batch fetch all items (Optimasi: Hindari query SQLite berulang dalam loop)
  const allItems = await new Promise((resolve, reject) => {
    db.all("SELECT * FROM product_group_items", [], (err, rows) => {
      if (err) return reject(err);
      resolve(rows);
    });
  });

  // Map items ke group
  const groupItemsMap = {};
  const allCodesSet = new Set();
  
  groups.forEach(g => {
    groupItemsMap[g.id] = [];
  });

  allItems.forEach(item => {
    if (groupItemsMap[item.group_id]) {
      groupItemsMap[item.group_id].push(item);
    }
    if (item.product_code) allCodesSet.add(item.product_code);
  });

  const uniqueCodes = Array.from(allCodesSet);
  
  let rawModuleStats = [];
  let rawResellerStats = [];

  // 2. Batch fetch data transaksi dari SQL Server (Optimasi: Hanya 2 query besar)
  if (uniqueCodes.length > 0) {
    const escapedCodes = uniqueCodes
      .filter(c => c && typeof c === 'string')
      .map(c => escapeSql(c.trim()))
      .join(',');
    
    if (escapedCodes.length > 0) {
    
    // Query 1: Group by Product + Module
    const queryModule = `
      SELECT
        t.kode_produk,
        t.kode_modul,
        m.label as nama_modul,
        COUNT(*) as total_trx,
        SUM(CASE WHEN t.status = 20 THEN 1 ELSE 0 END) as sukses,
        SUM(CASE WHEN t.status = 20 THEN ISNULL(t.harga_beli, 0) ELSE 0 END) as total_pemakaian
      FROM transaksi t
      LEFT JOIN modul m ON t.kode_modul = m.kode
      WHERE t.kode_produk IN (${escapedCodes})
        AND t.tgl_entri >= CONVERT(DATETIME, '${startDate} 00:00:00', 120)
        AND t.tgl_entri <= CONVERT(DATETIME, '${endDate} 23:59:59', 120)
      GROUP BY t.kode_produk, t.kode_modul, m.label
    `;

    // Query 2: Group by Product + Reseller
    const queryReseller = `
      SELECT
        t.kode_produk,
        t.kode_reseller,
        r.nama as nama_reseller,
        COUNT(*) as total_trx,
        SUM(CASE WHEN t.status = 20 THEN 1 ELSE 0 END) as sukses,
        SUM(CASE WHEN t.status = 20 THEN ISNULL(t.harga_beli, 0) ELSE 0 END) as total_pemakaian
      FROM transaksi t
      LEFT JOIN reseller r ON t.kode_reseller = r.kode
      WHERE t.kode_produk IN (${escapedCodes})
        AND t.tgl_entri >= CONVERT(DATETIME, '${startDate} 00:00:00', 120)
        AND t.tgl_entri <= CONVERT(DATETIME, '${endDate} 23:59:59', 120)
      GROUP BY t.kode_produk, t.kode_reseller, r.nama
    `;

    try {
      // Jalankan paralel
      const [resModule, resReseller] = await Promise.all([
        sqlsvc.query(queryModule),
        sqlsvc.query(queryReseller)
      ]);
      rawModuleStats = resModule || [];
      rawResellerStats = resReseller || [];
    } catch (e) {
      console.error("[ProductReport] Batch Query Error:", e);
    }
    }
  }

  // 3. Process & Aggregate data per group in-memory
  const reportData = groups.map(group => {
    const items = groupItemsMap[group.id] || [];
    const groupCodes = new Set(items.map(i => i.product_code));

    // Filter raw stats yang milik grup ini
    const groupModuleRows = rawModuleStats.filter(r => groupCodes.has(r.kode_produk));
    const groupResellerRows = rawResellerStats.filter(r => groupCodes.has(r.kode_produk));

    // Helper untuk agregasi
    const aggregate = (rows, keyField, nameField, nameKey) => {
      const map = {};
      rows.forEach(row => {
        const k = row[keyField];
        if (!map[k]) map[k] = { [keyField]: k, [nameKey]: row[nameField], total_trx: 0, sukses: 0, total_pemakaian: 0 };
        map[k].total_trx += row.total_trx;
        map[k].sukses += row.sukses;
        map[k].total_pemakaian += row.total_pemakaian;
      });
      return Object.values(map).sort((a, b) => b.total_pemakaian - a.total_pemakaian);
    };

    return {
      group_id: group.id,
      group_name: group.name,
      items: items,
      stats: aggregate(groupModuleRows, 'kode_modul', 'nama_modul', 'nama_modul'),
      codeStats: aggregate(groupModuleRows, 'kode_produk', '', ''), // Nama produk tidak ada di query ini, cukup kode
      resellerStats: aggregate(groupResellerRows, 'kode_reseller', 'nama_reseller', 'nama_reseller')
    };
  });

  return reportData;
}

module.exports = { 
  getProductGroups,
  addProductGroup,
  updateProductGroup,
  deleteProductGroup,
  getProductGroupItems,
  addProductGroupItem,
  removeProductGroupItem,
  getGroupedProductReport 
};
