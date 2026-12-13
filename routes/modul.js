const express = require("express");
const router = express.Router();
const sqlite = require("../config/db");
const sqlsvc = require("../services/sqlserver");

// ======================================================================
// Ambil semua modul dari SQL Server + gabung chat_id dari SQLite
// ======================================================================
router.get("/", async (req, res) => {
  try {
    const mssql = require("mssql");
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = 100;
    const offset = (page - 1) * limit;

    const { kode, label, status } = req.query;
    let whereClauses = [];
    let params = [];

    if (kode) { whereClauses.push("kode LIKE @kode"); params.push({name: 'kode', type: mssql.NVarChar, value: `%${kode}%`}); }
    if (label) { whereClauses.push("label LIKE @label"); params.push({name: 'label', type: mssql.NVarChar, value: `%${label}%`}); }
    if (status) {
        if (status === 'aktif') { whereClauses.push("aktif = 1"); }
        else if (status === 'nonaktif') { whereClauses.push("aktif = 0"); }
    }

    const whereSQL = whereClauses.length ? "WHERE " + whereClauses.join(" AND ") : "";

    // 1. Hitung Total
    const countSql = `SELECT COUNT(*) as total FROM modul ${whereSQL}`;
    const countRes = await sqlsvc.query(countSql, params);
    const totalRows = countRes[0]?.total || 0;
    const totalPages = Math.ceil(totalRows / limit);

    // 2. Ambil Data
    const sql = `
      SELECT kode, label, aktif, saldo
      FROM modul
      ${whereSQL}
      ORDER BY kode ASC
      OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY
    `;

    // Clone params dan tambah offset/limit
    const dataParams = [...params];
    dataParams.push({name: 'offset', type: mssql.Int, value: offset});
    dataParams.push({name: 'limit', type: mssql.Int, value: limit});

    const modul = await sqlsvc.query(sql, dataParams);

    // Ambil chat id mapping dari SQLite
    const rows = await new Promise(resolve => {
      sqlite.all("SELECT kode, telegram_chat_id FROM modul_telegram", (err, r) => {
        if (err) return resolve([]);
        resolve(r);
      });
    });

    const chatMap = {};
    rows.forEach(r => chatMap[r.kode] = r.telegram_chat_id);

    modul.forEach(m => {
      m.telegram_chat_id = chatMap[m.kode] || "";
    });

    res.render("modul/index", {
      modul,
      csrfToken: req.csrfToken(),
      page,
      totalPages,
      filters: req.query
    });

  } catch (err) {
    res.status(500).send("SQL ERROR: " + err.message);
  }
});

// ======================================================================
// FORM EDIT
// ======================================================================
router.get("/edit/:kode", async (req, res) => {
  let kode = req.params.kode;
  const mssql = require("mssql");

  // Input validation
  if (!kode || kode.trim().length === 0 || kode.trim().length > 50) {
    return res.status(400).send("Invalid kode parameter");
  }
  kode = kode.trim();

  try {
    const sql = `
      SELECT kode, label, aktif, saldo
      FROM modul
      WHERE kode = @kode
    `;
    const data = await sqlsvc.query(sql, [{ name: "kode", type: mssql.NVarChar, value: kode }]);

    if (!data.length) return res.status(404).send("Modul tidak ditemukan");

    // Ambil chat id dari SQLite
    const chat = await new Promise(resolve => {
      sqlite.get(
        "SELECT telegram_chat_id FROM modul_telegram WHERE kode = ?",
        [kode],
        (err, r) => resolve(r ? r.telegram_chat_id : "")
      );
    });

    data[0].telegram_chat_id = chat;

    res.render("modul/edit", { m: data[0], csrfToken: req.csrfToken() });

  } catch (err) {
    res.status(500).send("SQL ERROR: " + err.message);
  }
});

// ======================================================================
// UPDATE KE SQLITE PEMETAAN TELEGRAM
// ======================================================================
router.post("/save", (req, res) => {
  let { kode, telegram_chat_id } = req.body;

  // Input validation
  if (!kode || kode.trim().length === 0 || kode.trim().length > 50) {
    return res.status(400).send("Invalid kode");
  }
  if (telegram_chat_id && telegram_chat_id.trim().length > 255) {
    return res.status(400).send("Chat ID terlalu panjang");
  }

  kode = kode.trim();
  telegram_chat_id = (telegram_chat_id || "").trim();

  sqlite.run(
    "INSERT OR REPLACE INTO modul_telegram (kode, telegram_chat_id) VALUES (?, ?)",
    [kode, telegram_chat_id],
    err => {
      if (err) return res.status(500).send("SQLite ERROR: " + err.message);
      res.redirect("/modul");
    }
  );
});

module.exports = router;
