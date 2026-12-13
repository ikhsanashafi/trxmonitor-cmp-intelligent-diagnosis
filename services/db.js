const sqlite3 = require('sqlite3').verbose();
const path = require('path');

// Lokasi file database. Menggunakan config.sqlite di root project.
const dbPath = path.resolve(__dirname, '../config.sqlite');

const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('Gagal terhubung ke database SQLite:', err.message);
  } else {
    console.log('Berhasil terhubung ke database SQLite (config.sqlite).');
  }
});

module.exports = db;