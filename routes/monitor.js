// routes/monitor.js
const express = require("express");
const router = express.Router();
const sql = require("../services/sqlserver");
const mssql = require("mssql");
const ExcelJS = require("exceljs");

// =============================
// HELPER
// =============================

function toInt(v, fb) {
  const n = parseInt(v);
  return Number.isFinite(n) ? n : fb;
}

// Helper untuk mengubah objek parameter menjadi array yang diharapkan oleh sql.query
function buildParams(paramsObj) {
  const params = [];
  for (const key in paramsObj) {
    // Secara otomatis menentukan tipe data untuk beberapa kasus umum
    let type = mssql.NVarChar;
    if (typeof paramsObj[key] === 'number' && Number.isInteger(paramsObj[key])) type = mssql.Int;
    if (paramsObj[key] instanceof Date) type = mssql.DateTime;

    params.push({ name: key, type: type, value: paramsObj[key] });
  }
  return params;
}

// ======================================================================
// /monitor  (HALAMAN UTAMA)
// ======================================================================

router.get("/", async (req, res) => {
  try {

    const kode_produk = req.query.kode_produk || "";
    const tujuan = req.query.tujuan || "";
    const reseller = req.query.reseller || "";
    const modul = req.query.modul || "";

    const today = new Date().toISOString().slice(0, 10);
    const start = req.query.start || today;
    const end = req.query.end || today;

    const allowedPage = [10, 25, 50, 100];
    const perpage = allowedPage.includes(toInt(req.query.perpage, 10))
      ? toInt(req.query.perpage, 10)
      : 10;

    const page = Math.max(1, toInt(req.query.page, 1));
    const offset = (page - 1) * perpage;

    // WHERE Builder
    const whereClauses = [];
    const params = {};
    if (start) { whereClauses.push(`CONVERT(date, tgl_entri) >= @start`); params.start = start; }
    if (end) { whereClauses.push(`CONVERT(date, tgl_entri) <= @end`); params.end = end; }
    if (kode_produk) { whereClauses.push(`kode_produk LIKE @kode_produk`); params.kode_produk = `%${kode_produk}%`; }
    if (tujuan) { whereClauses.push(`tujuan LIKE @tujuan`); params.tujuan = `%${tujuan}%`; }
    if (reseller) { whereClauses.push(`kode_reseller LIKE @reseller`); params.reseller = `%${reseller}%`; }
    if (modul) { whereClauses.push(`kode_modul LIKE @modul`); params.modul = `%${modul}%`; }

    const whereSQL = whereClauses.length ? `WHERE ${whereClauses.join(" AND ")}` : "";

    // TOTAL ROWS
    const c = await sql.query(`
      SELECT COUNT_BIG(1) AS c
      FROM transaksi
      ${whereSQL}
    `, buildParams(params));

    const totalRows = Number(c?.[0]?.c || 0);
    const totalPages = Math.max(1, Math.ceil(totalRows / perpage));

    // AMBIL DATA
    const rows = await sql.query(`
      SELECT kode,
             CONVERT(varchar(19), tgl_entri, 120) AS tgl_entri,
             kode_produk, tujuan, kode_reseller, kode_modul,
             harga_beli, harga,
             (harga - harga_beli) AS laba,
             status,
             CASE status
               WHEN 2  THEN 'Pending'
               WHEN 20 THEN 'Sukses'
               WHEN 40 THEN 'Gagal'
               WHEN 47 THEN 'Produk Gangguan'
               WHEN 50 THEN 'Dibatalkan'
               WHEN 52 THEN 'Tujuan Salah'
               WHEN 53 THEN 'Luar Wilayah'
               ELSE CONCAT('Status ', status)
             END AS status_text
      FROM transaksi
      ${whereSQL}
      ORDER BY kode DESC
      OFFSET @offset ROWS FETCH NEXT @perpage ROWS ONLY
    `, buildParams({ ...params, offset, perpage }));

    // SUMMARY
const summary = await sql.query(`
  SELECT
    SUM(CASE WHEN status = 2 THEN 1 ELSE 0 END) AS pending,
    SUM(CASE WHEN status = 20 THEN 1 ELSE 0 END) AS success,
    SUM(CASE WHEN status IN (40,50,52,53) THEN 1 ELSE 0 END) AS failed,
    SUM(CASE WHEN status = 20 THEN harga - harga_beli ELSE 0 END) AS totalLaba,
    SUM(CASE WHEN status = 20 THEN harga ELSE 0 END) AS totalHargaJual,
    SUM(CASE WHEN status = 20 THEN harga_beli ELSE 0 END) AS totalHargaBeli
  FROM transaksi
  ${whereSQL}
`, buildParams(params));

    // =============================
    // CHART HARIAN (PER JAM) — DETAIL
    // =============================
    const perHariDetail = await sql.query(`
      SELECT 
        RIGHT('0' + CAST(DATEPART(HOUR, tgl_entri) AS varchar), 2) AS jam,

        COUNT(*) AS total_trans,
        SUM(CASE WHEN status = 20 THEN 1 ELSE 0 END) AS total_success,
        SUM(CASE WHEN status IN (40,50,52,53) THEN 1 ELSE 0 END) AS total_failed,

        -- Dari sukses saja
        SUM(CASE WHEN status = 20 THEN harga_beli ELSE 0 END) AS total_harga_beli,
        SUM(CASE WHEN status = 20 THEN harga ELSE 0 END) AS total_harga_jual,
        SUM(CASE WHEN status = 20 THEN (harga - harga_beli) ELSE 0 END) AS total_laba

      FROM transaksi
      WHERE CONVERT(date, tgl_entri) = @start
      GROUP BY DATEPART(HOUR, tgl_entri)
      ORDER BY jam
    `, buildParams({ start }));

      // =============================
      // CHART BULANAN (PER HARI) — DETAIL
      // =============================
    const bulan = start.slice(0, 7);
      const perBulanDetail = await sql.query(`
        SELECT 
          DAY(tgl_entri) AS hari,

          COUNT(*) AS total_trans,
          SUM(CASE WHEN status = 20 THEN 1 ELSE 0 END) AS total_success,
          SUM(CASE WHEN status IN (40,50,52,53) THEN 1 ELSE 0 END) AS total_failed,

          SUM(CASE WHEN status = 20 THEN harga_beli ELSE 0 END) AS total_harga_beli,
          SUM(CASE WHEN status = 20 THEN harga ELSE 0 END) AS total_harga_jual,
          SUM(CASE WHEN status = 20 THEN (harga - harga_beli) ELSE 0 END) AS total_laba

        FROM transaksi
        WHERE CONVERT(varchar(7), tgl_entri, 120) = @bulan
        GROUP BY DAY(tgl_entri)
        ORDER BY hari
      `, buildParams({ bulan }));

    // TOTAL HARI & BULAN
    const totalHari = perHariDetail.reduce((a, b) => a + Number(b.total_trans || 0), 0);
    const totalBulan = perBulanDetail.reduce((a, b) => a + Number(b.total_trans || 0), 0);

res.render("monitor", {
  rows,
  page,
  totalPages,
  perpage,
  totalRows,

  start, end, kode_produk, tujuan, reseller, modul,

  summary: summary[0] || { 
    pending: 0, 
    success: 0, 
    failed: 0,
    totalLaba: 0,
    totalHargaJual: 0,
    totalHargaBeli: 0
  },
  chartHari: {
    labels: perHariDetail.map(x => x.jam),
    values: perHariDetail.map(x => Number(x.total_trans)),
    total: totalHari
  },

  chartBulan: {
    labels: perBulanDetail.map(x => String(x.hari)),
    values: perBulanDetail.map(x => Number(x.total_trans)),
    total: totalBulan
  },
  chartHariDetail: {
    labels: perHariDetail.map(x => x.jam),
    totalTrans: perHariDetail.map(x => Number(x.total_trans)),
    totalSuccess: perHariDetail.map(x => Number(x.total_success)),
    totalFailed: perHariDetail.map(x => Number(x.total_failed)),
    totalHargaBeli: perHariDetail.map(x => Number(x.total_harga_beli)),
    totalHargaJual: perHariDetail.map(x => Number(x.total_harga_jual)),
    totalLaba: perHariDetail.map(x => Number(x.total_laba)),
  },

  chartBulanDetail: {
    labels: perBulanDetail.map(x => String(x.hari)),
    totalTrans: perBulanDetail.map(x => Number(x.total_trans)),
    totalSuccess: perBulanDetail.map(x => Number(x.total_success)),
    totalFailed: perBulanDetail.map(x => Number(x.total_failed)),
    totalHargaBeli: perBulanDetail.map(x => Number(x.total_harga_beli)),
    totalHargaJual: perBulanDetail.map(x => Number(x.total_harga_jual)),
    totalLaba: perBulanDetail.map(x => Number(x.total_laba)),
  },

});


  } catch (err) {
    console.error("ERR /monitor:", err);
    res.status(500).send("Internal Server Error");
  }
});

async function getCompareData({ reseller, start_date, end_date }) {
  const today = new Date().toISOString().slice(0, 10);

  // 1. Get distinct products in range and today
  const rangeRows = await sql.query(
    `SELECT DISTINCT kode_produk FROM transaksi WHERE kode_reseller=@reseller AND CONVERT(date, tgl_entri) BETWEEN @start_date AND @end_date`,
    buildParams({ reseller, start_date, end_date })
  );
  const todayRows = await sql.query(
    `SELECT DISTINCT kode_produk FROM transaksi WHERE kode_reseller=@reseller AND CONVERT(date, tgl_entri) = @today`,
    buildParams({ reseller, today })
  );

  const rangeSet = new Set(rangeRows.map(r => r.kode_produk));
  if (rangeSet.size === 0) {
    return { rangeSet, todaySet: new Set(), totalMap: {}, lastTransMap: {} };
  }
  const todaySet = new Set(todayRows.map(r => r.kode_produk));

  // 2. Get totals for products in range (successful transactions only)
  const totalRows = await sql.query(`
    SELECT
      kode_produk,
      COUNT(*) AS total_trans,
      SUM(harga_beli) AS total_harga_beli,
      SUM(harga) AS total_harga,
      SUM(harga - harga_beli) AS total_laba
    FROM transaksi
    WHERE kode_reseller=@reseller
      AND status = 20
      AND CONVERT(date, tgl_entri) BETWEEN @start_date AND @end_date
    GROUP BY kode_produk
  `, buildParams({ reseller, start_date, end_date }));

  const totalMap = totalRows.reduce((acc, r) => {
    acc[r.kode_produk] = r;
    return acc;
  }, {});

  // 3. Get last transaction for each product (Optimized: GROUP BY instead of Window Function & remove IN clause)
  const lastTransRows = await sql.query(`
    SELECT
      kode_produk,
      CONVERT(varchar(19), MAX(tgl_entri), 120) AS waktu
    FROM transaksi
    WHERE kode_reseller = @reseller
    GROUP BY kode_produk
  `, buildParams({ reseller }));

  const lastTransMap = lastTransRows.reduce((acc, r) => {
    acc[r.kode_produk] = r.waktu;
    return acc;
  }, {});

  return { rangeSet, todaySet, totalMap, lastTransMap };
}

function createCompareRows(rangeSet, todaySet, totalMap, lastTransMap) {
  const compareRows = [];
  for (const prod of rangeSet) {
    const missingToday = !todaySet.has(prod);
    const t = totalMap[prod] || {
      total_trans: 0,
      total_harga_beli: 0,
      total_harga: 0,
      total_laba: 0,
    };

    compareRows.push({
      produk: prod,
      inRange: true,
      today: !missingToday,
      statusText: missingToday ? "Belum Transaksi Hari Ini" : "Sudah",
      statusCode: missingToday ? "missing" : "ok",
      lastTrans: lastTransMap[prod] || "-",
      totalTrans: t.total_trans,
      totalHargaBeli: t.total_harga_beli,
      totalHarga: t.total_harga,
      totalLaba: t.total_laba,
    });
  }
  return compareRows;
}

function filterCompareData(rows, { compareStatus, produk }) {
  let filteredRows = [...rows];

  // FILTER STATUS
  if (compareStatus === "ok") {
    filteredRows = filteredRows.filter((r) => r.statusCode === "ok");
  }
  if (compareStatus === "missing") {
    filteredRows = filteredRows.filter((r) => r.statusCode === "missing");
  }

  // FILTER PRODUK
  if (produk) {
    filteredRows = filteredRows.filter((r) => r.produk.toLowerCase().includes(produk.toLowerCase()));
  }
  return filteredRows;
}

// ======================================================================
// /monitor/compare — COMPARE RANGE VS HARI INI
// ======================================================================

router.get("/compare", async (req, res) => {
  try {
    const reseller = req.query.reseller || "";
    const start_date = req.query.start_date || "";
    const end_date = req.query.end_date || "";
    const compareStatus = req.query.compare_status || "";
    const produk = req.query.produk || "";

    if (!reseller || !start_date || !end_date) {
      return res.render("monitor_compare", {
        reseller, start_date, end_date,
        compareStatus, produk,
        compareRows: [],
        error: "Pilih reseller dan rentang tanggal terlebih dahulu, untuk rentan tanggal yang di pilih akan di bandingkan dengan hari sekarang"
      });
    }

    const { rangeSet, todaySet, totalMap, lastTransMap } = await getCompareData({ reseller, start_date, end_date });

    let compareRows = createCompareRows(rangeSet, todaySet, totalMap, lastTransMap);
    compareRows = filterCompareData(compareRows, { compareStatus, produk });

    res.render("monitor_compare", {
      reseller, start_date, end_date,
      compareStatus, produk,
      compareRows,
      error: null
    });

  } catch (err) {
    console.error("ERR /monitor/compare:", err);
    res.status(500).send("Internal Server Error");
  }
});

// ======================================================================
// EXPORT EXCEL
// ======================================================================

router.get("/compare/export", async (req, res) => {
  try {
    const reseller = req.query.reseller || "";
    const start_date = req.query.start_date || "";
    const end_date = req.query.end_date || "";
    const compareStatus = req.query.compare_status || "";
    const produk = req.query.produk || "";

    if (!reseller || !start_date || !end_date)
      return res.status(400).send("Parameter kurang");

    const { rangeSet, todaySet, lastTransMap } = await getCompareData({ reseller, start_date, end_date });

    let rows = createCompareRows(rangeSet, todaySet, {}, lastTransMap).map(r => ({
      produk: r.produk,
      inRange: "Ya",
      today: r.today ? "Ya" : "Tidak",
      status: r.statusText,
      statusCode: r.statusCode,
      lastTrans: r.lastTrans,
    }));
    rows = filterCompareData(rows, { compareStatus, produk });

    // EXPORT EXCEL
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Compare");

    ws.addRow(["Produk", "Range", "Hari Ini", "Status", "Transaksi Terakhir"]);
    rows.forEach(r => ws.addRow([r.produk, r.inRange, r.today, r.status, r.lastTrans]));

    res.setHeader("Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );

    res.setHeader(
      "Content-Disposition",
      `attachment; filename=compare_${start_date}_${end_date}_${reseller}.xlsx`
    );

    await wb.xlsx.write(res);
    res.end();

  } catch (err) {
    console.error("ERR export excel:", err);
    res.status(500).send("Export gagal");
  }
});

module.exports = router;
