// routes/telegram_log.js
const express = require("express");
const router = express.Router();
const db = require("../config/db");

// Format waktu WIB
function toWIB(ts) {
  if (!ts) return "-";
  try {
    // Tambahkan 'Z' untuk menandakan bahwa timestamp dari DB adalah UTC.
    // Ini akan memastikan konversi ke WIB (Asia/Jakarta) akurat.
    const utcDate = new Date(ts.endsWith('Z') ? ts : ts + 'Z');
    return utcDate.toLocaleString("id-ID", { timeZone: "Asia/Jakarta" });
  } catch (e) {
    return ts;
  }
}

router.get("/", (req, res) => {
  db.all(
    "SELECT id, message, response, created_at FROM telegram_log ORDER BY id DESC LIMIT 50",
    (err, rows) => {
      if (err) {
        console.error("[telegram_log] DB error:", err);
        return res.status(500).send("Database error: " + err.message);
      }

      res.render("telegram_log", {
        rows: rows || [],
        toWIB
      });
    }
  );
});


module.exports = router;
