// config/db.js
const sqlite3 = require("sqlite3").verbose();
const path = require("path");
const dbPath = path.join(__dirname, "..", "config.sqlite");

const db = new sqlite3.Database(dbPath);

db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS config (
    key TEXT PRIMARY KEY,
    value TEXT
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS notif_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kode TEXT,
    tujuan TEXT,
    status INTEGER,
    message TEXT,
    waktu TEXT
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS blocked_reseller_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kode_reseller TEXT,
    tujuan TEXT,
    total INTEGER,
    waktu TEXT
  )`);
});

module.exports = db;
