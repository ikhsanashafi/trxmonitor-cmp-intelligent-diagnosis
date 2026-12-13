const db = require('./db');

const activityLogService = {
  init: async () => {
    const sql = `
      CREATE TABLE IF NOT EXISTS activity_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        username TEXT,
        method TEXT,
        url TEXT,
        ip TEXT,
        user_agent TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `;
    return new Promise((resolve, reject) => {
        db.run(sql, (err) => {
            if (err) reject(err);
            else resolve();
        });
    });
  },

  log: (userId, username, method, url, ip, userAgent) => {
    const sql = `INSERT INTO activity_logs (user_id, username, method, url, ip, user_agent) VALUES (?, ?, ?, ?, ?, ?)`;
    db.run(sql, [userId, username, method, url, ip, userAgent], (err) => {
        if (err) console.error("Activity Log Error:", err.message);
    });
  },

  getLogs: (limit, offset) => {
    return new Promise((resolve, reject) => {
      db.all("SELECT * FROM activity_logs ORDER BY id DESC LIMIT ? OFFSET ?", [limit, offset], (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
  },

  countLogs: () => {
    return new Promise((resolve, reject) => {
      db.get("SELECT COUNT(*) as count FROM activity_logs", (err, row) => {
        if (err) reject(err);
        else resolve(row ? row.count : 0);
      });
    });
  }
};

module.exports = activityLogService;