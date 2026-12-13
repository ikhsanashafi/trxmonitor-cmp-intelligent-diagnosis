// routes/config.js
const express = require("express");
const router = express.Router();
const db = require("../config/db");
const { encrypt } = require("../config/encryption");
const { ensureAdmin } = require("../middleware/auth");

router.use(ensureAdmin);

// helper
function setConfig(key, value) {
  return new Promise((resolve, reject) => {
    db.run("INSERT OR REPLACE INTO config (key, value) VALUES (?, ?)", [key, value], function(err) {
      if (err) return reject(err);
      resolve(true);
    });
  });
}

function getAllConfigs() {
  return new Promise((resolve) => {
    db.all("SELECT key, value FROM config", (err, rows) => {
      if (err) return resolve([]);
      resolve(rows);
    });
  });
}

// show form
router.get("/", async (req, res) => {
  const rows = await getAllConfigs();
  const obj = {};
  rows.forEach(r => {
    // Hide sensitive values from form display
    if (r.key === 'bot_token' || r.key === 'chat_id') {
      obj[r.key] = ''; // Don't expose values in HTML
    } else {
      obj[r.key] = r.value;
    }
  });
  
  // Pass CSRF token to form
  const csrfToken = req.csrfToken ? req.csrfToken() : '';
  res.render("config", { cfg: obj, csrfToken });
});

// save config
router.post("/save", async (req, res) => {
  const { bot_token, chat_id, notif_delay_minutes, notif_repeat_seconds, block_threshold } = req.body;

  // Input validation
  if (bot_token && bot_token.trim().length > 500) {
    return res.status(400).send("bot_token terlalu panjang");
  }
  if (chat_id && chat_id.trim().length > 100) {
    return res.status(400).send("chat_id terlalu panjang");
  }
  if (notif_delay_minutes && (isNaN(notif_delay_minutes) || notif_delay_minutes < 0 || notif_delay_minutes > 10080)) {
    return res.status(400).send("notif_delay_minutes harus angka antara 0-10080");
  }
  if (notif_repeat_seconds && (isNaN(notif_repeat_seconds) || notif_repeat_seconds < 0 || notif_repeat_seconds > 86400)) {
    return res.status(400).send("notif_repeat_seconds harus angka antara 0-86400");
  }
  if (block_threshold && (isNaN(block_threshold) || block_threshold < 0)) {
    return res.status(400).send("block_threshold harus angka positif");
  }

  try {
    if (bot_token && bot_token.trim()) await setConfig("bot_token", bot_token.trim());
    if (chat_id && chat_id.trim()) await setConfig("chat_id", chat_id.trim());
    if (notif_delay_minutes) await setConfig("notif_delay_minutes", String(parseInt(notif_delay_minutes)));
    if (notif_repeat_seconds) await setConfig("notif_repeat_seconds", String(parseInt(notif_repeat_seconds)));
    if (block_threshold) await setConfig("block_threshold", String(parseInt(block_threshold)));

    // sql connection: user should provide JSON for mssql config; we encrypt it
    if (req.body.sql_host && req.body.sql_user && req.body.sql_password && req.body.sql_database) {
      // Validate SQL inputs
      if (req.body.sql_host.length > 100 || req.body.sql_user.length > 100 || req.body.sql_password.length > 200 || req.body.sql_database.length > 100) {
        return res.status(400).send("One or more SQL config values too long");
      }

      const sqlCfg = {
        user: req.body.sql_user.trim(),
        password: req.body.sql_password.trim(),
        server: req.body.sql_host.trim(),
        port: Math.min(65535, Math.max(1, parseInt(req.body.sql_port || "1433"))),
        database: req.body.sql_database.trim(),
        requestTimeout: 60000, // Default 60 seconds
        options: { encrypt: false, trustServerCertificate: true },
        pool: { max: 10, min: 0, idleTimeoutMillis: 30000 }
      };

      const enc = encrypt(sqlCfg);
      await setConfig("sql_conn", enc);
    }

    res.redirect("/config");
  } catch (e) {
    res.status(500).send("Error: " + (e.message || e));
  }
});

module.exports = router;
