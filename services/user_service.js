// d:\Kerja\trx-monitor\services\user_service.js
const db = require('./db');
const bcrypt = require('bcryptjs');

const userService = {
  // Inisialisasi tabel users jika belum ada
  init: async () => {
    const createTableSql = `
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT NOT NULL UNIQUE,
        password TEXT NOT NULL,
        full_name TEXT,
        role TEXT DEFAULT 'admin',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `;
    
    // Deteksi metode eksekusi DB
    if (typeof db.run === 'function') { // node-sqlite3
        await new Promise((resolve, reject) => {
            db.run(createTableSql, (err) => err ? reject(err) : resolve());
        });
    } else if (db.exec) { // better-sqlite3
        db.exec(createTableSql);
    } else if (db.query) { // mysql/pg wrapper
        await db.query(createTableSql);
    }

    // Cek apakah ada user admin & demo
    const adminUser = await userService.getUserByUsername('admin');
    if (!adminUser) {
      console.log("Membuat user default: admin / admin123");
      await userService.createUser('admin', 'admin123', 'Administrator', 'admin');
    }
    const demoUser = await userService.getUserByUsername('demo');
    if (!demoUser) {
      console.log("Membuat user demo portofolio: demo / demo123");
      await userService.createUser('demo', 'demo123', 'Portfolio Demo Visitor', 'admin');
    }
  },

  getAllUsers: async () => {
    const sql = 'SELECT id, username, full_name, role, created_at FROM users ORDER BY created_at DESC';
    if (typeof db.all === 'function') { // node-sqlite3
        return new Promise((resolve, reject) => db.all(sql, (err, rows) => err ? reject(err) : resolve(rows)));
    }
    if (db.prepare) return db.prepare(sql).all(); // better-sqlite3
    if (db.query) return (await db.query(sql)).rows || await db.query(sql); // pg/mysql wrapper
    throw new Error("Database adapter not supported");
  },

  getUserById: async (id) => {
    const sql = 'SELECT * FROM users WHERE id = ?';
    if (typeof db.get === 'function') { // node-sqlite3
        return new Promise((resolve, reject) => db.get(sql, [id], (err, row) => err ? reject(err) : resolve(row)));
    }
    if (db.prepare) return db.prepare(sql).get(id);
    if (db.query) { const res = await db.query(sql, [id]); return Array.isArray(res) ? res[0] : res; }
    throw new Error("Database adapter not supported");
  },

  getUserByUsername: async (username) => {
    const sql = 'SELECT * FROM users WHERE username = ?';
    if (typeof db.get === 'function') { // node-sqlite3
        return new Promise((resolve, reject) => db.get(sql, [username], (err, row) => err ? reject(err) : resolve(row)));
    }
    if (db.prepare) return db.prepare(sql).get(username); // better-sqlite3
    if (db.query) {
        const res = await db.query(sql, [username]);
        return Array.isArray(res) ? res[0] : res; 
    }
    throw new Error("Database adapter not supported");
  },

  createUser: async (username, password, fullName, role) => {
    const hashedPassword = await bcrypt.hash(password, 10);
    const sql = 'INSERT INTO users (username, password, full_name, role) VALUES (?, ?, ?, ?)';
    
    if (typeof db.run === 'function') { // node-sqlite3
        return new Promise((resolve, reject) => db.run(sql, [username, hashedPassword, fullName, role], (err) => err ? reject(err) : resolve()));
    }
    if (db.prepare) return db.prepare(sql).run(username, hashedPassword, fullName, role);
    if (db.query) return db.query(sql, [username, hashedPassword, fullName, role]);
    throw new Error("Database adapter not supported");
  },

  updateUser: async (id, fullName, role, password = null) => {
    let sql, params;
    if (password) {
      const hashedPassword = await bcrypt.hash(password, 10);
      sql = 'UPDATE users SET full_name = ?, role = ?, password = ? WHERE id = ?';
      params = [fullName, role, hashedPassword, id];
    } else {
      sql = 'UPDATE users SET full_name = ?, role = ? WHERE id = ?';
      params = [fullName, role, id];
    }

    if (typeof db.run === 'function') { // node-sqlite3
        return new Promise((resolve, reject) => db.run(sql, params, (err) => err ? reject(err) : resolve()));
    }
    if (db.prepare) return db.prepare(sql).run(...params);
    if (db.query) return db.query(sql, params);
    throw new Error("Database adapter not supported");
  },

  changePassword: async (id, newPassword) => {
    const hashedPassword = await bcrypt.hash(newPassword, 10);
    const sql = 'UPDATE users SET password = ? WHERE id = ?';
    
    if (typeof db.run === 'function') { // node-sqlite3
        return new Promise((resolve, reject) => db.run(sql, [hashedPassword, id], (err) => err ? reject(err) : resolve()));
    }
    if (db.prepare) return db.prepare(sql).run(hashedPassword, id);
    if (db.query) return db.query(sql, [hashedPassword, id]);
    throw new Error("Database adapter not supported");
  },

  deleteUser: async (id) => {
    const sql = 'DELETE FROM users WHERE id = ?';
    if (typeof db.run === 'function') { // node-sqlite3
        return new Promise((resolve, reject) => db.run(sql, [id], (err) => err ? reject(err) : resolve()));
    }
    if (db.prepare) return db.prepare(sql).run(id);
    if (db.query) return db.query(sql, [id]);
    throw new Error("Database adapter not supported");
  },

  verifyPassword: async (inputPassword, storedHash) => {
    return await bcrypt.compare(inputPassword, storedHash);
  }
};

module.exports = userService;
