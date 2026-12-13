// app.js
require("dotenv").config();
const express = require("express");
const bodyParser = require("body-parser");
const path = require("path");
const helmet = require("helmet");
const crypto = require('crypto');
const cookieParser = require('cookie-parser');
const csrf = require('csurf');
const session = require('express-session');

const engine = require("ejs-mate");   // <-- penting
const dashboard = require("./routes/dashboard");
const configRoutes = require("./routes/config");
const monitor = require("./services/monitor");
const snapshotScheduler = require('./services/snapshot_scheduler');
const telegramLogRoute = require("./routes/telegram_log");
const userService = require('./services/user_service');
const activityLogService = require('./services/activity_log_service');
const { ensureAuthenticated } = require('./middleware/auth');
const activityLogger = require('./middleware/activity_logger');

const rateLimit = require('express-rate-limit');




const app = express();

// Trust proxy (diperlukan jika di belakang Nginx/Cloudflare/Load Balancer)
// Mengatasi error: ERR_ERL_UNEXPECTED_X_FORWARDED_FOR
// Set ke 'true' atau IP range Cloudflare jika ingin lebih spesifik. Untuk Tunnel, 'true' biasanya aman.
app.set('trust proxy', 1);

// hide X-Powered-By header
app.disable('x-powered-by');

// Gunakan Helmet untuk mengatur header keamanan HTTP
// Basic helmet protection
app.use(helmet());

// Per-request CSP nonce and header to allow inline scripts that include the nonce
// and to allow CDN resources from jsdelivr used for Bootstrap and Chart.js.
app.use((req, res, next) => {
  const nonce = crypto.randomBytes(16).toString('base64');
  res.locals.cspNonce = nonce;

  const cspDirectives = [
    "default-src 'self'",
    // allow scripts from same origin, CDN, and inline scripts with the nonce
    `script-src 'self' https://cdn.jsdelivr.net 'nonce-${nonce}'`,
    // allow styles from same origin and CDN; bootstrap needs styles from CDN
    "style-src 'self' https://cdn.jsdelivr.net https://fonts.googleapis.com 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self' https://cdn.jsdelivr.net https://fonts.gstatic.com",
    // allow connections to CDN for source maps and XHR/fetch requests
    "connect-src 'self' https://cdn.jsdelivr.net",
  ];

  res.setHeader('Content-Security-Policy', cspDirectives.join('; '));
  next();
});

// aktifkan ejs-mate agar layout() bisa dipakai
app.engine("ejs", engine);
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

// Limit request body size to mitigate large payload abuse
app.use(bodyParser.urlencoded({ extended: false, limit: '100kb' }));
app.use(bodyParser.json({ limit: '100kb' }));

// Cookie parser for CSRF (must come before csrf middleware)
app.use(cookieParser());

// Session Setup
app.use(session({
  secret: process.env.SESSION_SECRET || 'rahasia_super_aman_trx_monitor',
  resave: false,
  saveUninitialized: false,
  cookie: {
    maxAge: 24 * 60 * 60 * 1000, // 1 hari
    httpOnly: true, // Mencegah XSS mengambil cookie
    secure: process.env.NODE_ENV === 'production',   // True hanya jika production (HTTPS)
    sameSite: 'lax' // Mencegah CSRF
  }
}));

// CSRF protection middleware (cookie-based, simple configuration)
const csrfProtection = csrf({ cookie: true });

// Basic rate limiting to mitigate brute force and DoS
const limiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 200, // limit each IP to 200 requests per windowMs
  standardHeaders: true,
  legacyHeaders: false,
});
app.use(limiter);

// Middleware untuk menyediakan data user ke semua view
app.use((req, res, next) => {
  res.locals.user = req.session.user || null;
  res.locals.isDemoMode = process.env.DEMO_MODE === 'true' || process.env.NODE_ENV === 'demo';
  next();
});


const fisikHarianRouter = require('./routes/fisik_harian');
const mutasiRouter = require('./routes/mutasi');
const supplierReportRouter = require('./routes/supplier_report');
const productReportRouter = require('./routes/laporan_produk');
const authRouter = require('./routes/auth');
const usersRouter = require('./routes/users');
const activityLogsRouter = require('./routes/activity_logs');

// Serve static files with safe defaults
app.use(express.static(path.join(__dirname, "public"), {
  dotfiles: 'ignore',
  index: false,
  maxAge: '1d'
}));

// Prevent favicon.ico 404s from hitting auth middleware
app.get('/favicon.ico', (req, res) => res.status(204).end());

// Auth Routes (Public)
app.use('/auth', csrfProtection, authRouter);

// Global Authentication Middleware
app.use(ensureAuthenticated);

if (typeof activityLogger === 'function') {
  app.use(activityLogger);
} else {
  console.warn("[WARN] activityLogger middleware is not a function, skipping logging.");
}

// Protected Routes
app.use('/fisik-harian', csrfProtection, fisikHarianRouter);
app.use('/mutasi', csrfProtection, mutasiRouter);
app.use('/laporan-modul', csrfProtection, supplierReportRouter);
app.use('/laporan-produk', csrfProtection, productReportRouter);
app.use('/users', csrfProtection, usersRouter);
app.use('/activity-logs', csrfProtection, activityLogsRouter);

// Routes (CSRF protection applied per route)
app.use("/", dashboard);
app.use("/config", csrfProtection, configRoutes);

app.use("/monitor", require("./routes/monitor"));
app.use("/autoblock", csrfProtection, require("./routes/autoblock"));
app.use("/modul", csrfProtection, require("./routes/modul"));
app.use("/telegram-log", telegramLogRoute);
app.use("/reseller", csrfProtection, require("./routes/reseller"));
app.use("/fisik", csrfProtection, require("./routes/fisik"));
app.use("/reconcile", csrfProtection, require("./routes/reconcile"));

// Global CSRF error handler
app.use((err, req, res, next) => {
  if (err.code === 'EBADCSRFTOKEN') {
    res.status(403).json({ ok: false, message: 'CSRF token validation failed' });
  } else {
    next(err);
  }
});



const port = process.env.PORT || 3000;
const server = app.listen(port, async () => {
  console.log(`Aplikasi berjalan di http://localhost:${port}`);

  // Menjalankan scheduler global yang sudah ada (untuk notif ke diri sendiri, autoblock, dll)
  await userService.init(); // Inisialisasi tabel user dan admin default
  await activityLogService.init(); // Inisialisasi tabel log aktivitas
  await monitor.startScheduler();
  snapshotScheduler.start(); // Menjalankan scheduler snapshot stok harian

});

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') {
    console.error(`\n[FATAL] Port ${port} sedang digunakan. Matikan proses node yang berjalan atau ubah PORT di .env.`);
    process.exit(1);
  }
});
