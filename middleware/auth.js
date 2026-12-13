// d:\Kerja\trx-monitor\middleware\auth.js
const ensureAuthenticated = (req, res, next) => {
  if (req.session && req.session.user) {
    return next();
  }
  req.session.returnTo = req.originalUrl;
  res.redirect('/auth/login');
};

const ensureAdmin = (req, res, next) => {
    if (req.session && req.session.user && req.session.user.role === 'admin') {
        return next();
    }
    res.status(403).send("Akses ditolak. Hanya admin yang boleh mengakses halaman ini.");
};

module.exports = { ensureAuthenticated, ensureAdmin };
