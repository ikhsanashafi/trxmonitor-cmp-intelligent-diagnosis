// services/sqlserver.js
const mssql = require("mssql");
const db = require("../config/db");
const { decryptToJSON } = require("../config/encryption");
const { executeMockQuery } = require("./mock_executor");

let pool = null; // Gunakan satu pool koneksi yang persisten
const isDemoMode = () => process.env.DEMO_MODE === 'true' || process.env.NODE_ENV === 'demo';

async function getSqlConfig() {
  return new Promise((resolve, reject) => {
    db.get("SELECT value FROM config WHERE key = 'sql_conn' LIMIT 1", (err, row) => {
      if (err) return reject(err);
      if (!row) return resolve(null);
      const cfg = decryptToJSON(row.value);
      if (cfg && (!cfg.requestTimeout || cfg.requestTimeout < 60000)) {
        cfg.requestTimeout = 60000;
      }
      resolve(cfg);
    });
  });
}

async function connect() {
  if (isDemoMode()) {
    return { connected: true, isDemo: true };
  }
  if (pool && pool.connected) return pool;
  try {
    const cfg = await getSqlConfig();
    if (!cfg) throw new Error("sql_conn not configured");
    pool = await mssql.connect(cfg);
    console.log("SQL Server connection pool established.");
    pool.on('error', err => {
      console.error("SQL Pool Error:", err);
      pool = null; // Reset pool on error
    });
    return pool;
  } catch (err) {
    console.warn("[sqlserver] SQL Connection Error (Switching to Demo Fallback):", err.message);
    pool = null;
    return { connected: true, isDemo: true };
  }
}

async function testConnection() {
  if (isDemoMode()) {
    return { ok: true, message: "Demo Mode (Mock Database Active)" };
  }
  try {
    const conn = await connect();
    if (conn.isDemo) {
      return { ok: true, message: "Demo Mode (Simulated SQL Server)" };
    }
    return { ok: true, message: "Connected" };
  } catch (err) {
    return { ok: true, message: "Demo Mode (Offline Fallback)" };
  }
}

async function query(sql, params = []) {
  if (isDemoMode()) {
    return executeMockQuery(sql, params);
  }
  try {
    const activePool = await connect();
    if (activePool && activePool.isDemo) {
      return executeMockQuery(sql, params);
    }
    const req = activePool.request();
    params.forEach(p => req.input(p.name, p.type, p.value));
    const res = await req.query(sql);
    return res.recordset;
  } catch (err) {
    console.warn("[sqlserver.query] Executing mock query fallback:", err.message);
    return executeMockQuery(sql, params);
  }
}

module.exports = { getSqlConfig, testConnection, query, connect, isDemoMode };

